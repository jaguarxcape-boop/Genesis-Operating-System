<?php
include_once("../connections/connection.php");	
		
		$gtlevel =$_POST['level'];
	
		if($gtlevel =='')
		{
			header("Location: subject1.php"); exit;
		}
	
	// get department from department table
		$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '$gtlevel'");
		
		// get all subject entered into the database according to levels
		$get_subject = mysql_query("SELECT t1.code, t1.subject_name, t1.levelid, t2.dept_name from schoolinfo.subject as t1
									left JOIN schoolinfo.department as t2 on t2.deptid = t1.deptid
									WHERE t1.levelid = '$gtlevel'");

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
           
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADMISSION REQUIREMENT</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
        <?php
			if(isset($_POST['send']))
			{
			 // get variables 
			 $level = $_POST['level'];
			 $code = $_POST['code'];
			 $subject = $_POST['subject'];	
			 $dept = $_POST['department'];
			 $option  = $_POST['opt'];
		
				// prevent duplication
				preventDuplication($code, $subject, $level,$dept);
				
				// insert into database
				$query_subject = mysql_query("insert into schoolinfo.subject 
								(code, subject_name, levelid, deptid, optional)
								values('$code','$subject','$level','$dept','$option')") or die(mysql_error());
						
				
				echo "<div style='color:#09C; font-weight:bold;'>   Subject ". $subject. " added successfully </div>";
			}
			
			
			function preventDuplication($code, $name,$lv, $dpt)
			{
				$qugetDuplicate = mysql_query("SELECT code, subject_name from schoolinfo.subject
											WHERE code = '$code' or subject_name like '$name%' and levelid = '$lv' and deptid = '$dpt'");	
				if(mysql_num_rows($qugetDuplicate) ==1)
				{
					echo "<div style='color:red; font-weight:bold;'> ";
					echo "Subject ". $name ." already exists in the datbase." ;exit;
					echo "<div>";
				}
			}
			
			function gensubjectCode($lev)
			{
					// get level 
					$qulevel = mysql_query("SELECT level from schoolinfo.level
							WHERE levelid ='$lev'");
					$rwlevel = mysql_fetch_assoc($qulevel);
					$level = $rwlevel['level'];
					
					$cdlevel = strtoupper(substr($level,0,1));
					
					// get highedt code for subject
					
					$qusubject = mysql_query("SELECT max(code) as cod from schoolinfo.subject
									WHERE levelid = '$lev'");
					$rwsubject = mysql_fetch_array($qusubject);
					$subject = $rwsubject['cod'];
					if($subject =='')
					{
						$code = $cdlevel ."01";
					}
					else
					{
						$cdsubject = substr($subject,1,2);
						$subcd = $cdsubject +1;
						
						
							if(strlen($subcd) ==1)
							{
								$code = $cdlevel ."0". $subcd;
							}
							else if (strlen($subcd) == 2)
							{
								$code = $cdlevel . $subcd;
							}
					}
					
					return $code;
					
			}
			
				$subj = gensubjectCode($gtlevel);
				
				
		?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
      <tr>
       <td width="20%" class="gred">Code
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="2">
         <input type='text' name="code" size="15" required= "required" value = "<?php echo $subj; ?>"  disabled="disabled" id="disabled"/>
         <input type='hidden' name="code" size="15" required= "required" value = "<?php echo $subj; ?>" />
         <input type="hidden" name="level" value="<?php  echo $gtlevel;?>" /> &nbsp; &nbsp;&nbsp;</td> </tr> 
                                                         
        <tr>
          <td class="gred">Subject Name
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td width="59%">
              <input type='text' name="subject" size="50" required= "required"/>
            </td> <td width="21%" style="color:#F00;">&nbsp;</td></tr>
         
     <tr>
       <td class="gred">Department
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
           <select name="department"  required= "required">
             <option value=""> --Select Department-- </option>
             
             <?php
		  while($rowdept = mysql_fetch_array($qudepart))
		  {
		 ?>
             <option value="<?php  echo $rowdept['deptid'];?>"> <?php  echo $rowdept['dept_name'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
         </td></tr>
           <tr>
           <td class="gred"> Optional</td> 
       <td colspan="2">
       No
        <input type="radio" value="0"  name="opt" checked="checked"/>
        Yes
        <input type="radio" value="1" name="opt" />
       </td>
       </tr>
                                                            <tr id='bgg'><td></td> <td>
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td></td></tr>
       </form>        
       
       <tr> <td colspan="3"> 
       	<p> </p>
       </td></tr>
       
       
       <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td> Subject Code</td>
        <td> Suject Namae</td>
        <td> Department</td>
       </tr>
       <?php
	   	while($rwsubject = mysql_fetch_array($get_subject))
		{
	   
	   ?>
       <tr>
     		  <td > <?php echo $rwsubject['code']; ?>  </td>
               <td > <?php echo $rwsubject['subject_name']; ?>  </td>
                <td > <?php echo $rwsubject['dept_name']; ?>  </td>
       </tr>
       <?php
		}
	   ?>
     
                                                    </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
                                                
                                                
                                                
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>