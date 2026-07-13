<?php
include_once("../connections/connection.php");	

		//get form variable
		$gtlevel = $_POST['level'];
		
		if($gtlevel=='')
		{
			header("Location: index.php");exit;
		}
		
	function genRegno()
	{
		$year = date('Y');
		$year2 = substr($year,2,2);
		
		$rs ="SELECT max(regno) as id from schoolinfo.student_tb
				WHERE regno like 'JSF/$year2/%'";
		$qu = mysql_query($rs);
		$rw =mysql_fetch_array($qu);
		$regno = substr($rw['id'],7,3);
		
		if($regno =='')
		{
			$id = "JSF/".$year2 . "/001"; 
		}
		else
		{
			$rgno = $regno+1;
			
			if(strlen($rgno) ==1)
			{
				$id = "JSF/".$year2 . "/00".$rgno ;
			}
			else if (strlen($rgno) == 2)
			{
				$id = "JSF/".$year2 . "/0".$rgno ;
			}
			else if (strlen($rgno) == 3)
			{
				$id = "JSF/".$year2 . "/".$rgno ;
			}
		 
		}
		echo $id;	
	}
	
	function genAddissionNo()
	{
		
	}
	// get department from department table
		$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '$gtlevel'");

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - transfere</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js" > </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		            
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
   
                                                
                                                
                                                
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:0%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADMISSION REQUIREMENT</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
           <form name="frm" action="admisionconfig.php" method="post">                                                 
      <tr style="font-size:12px; font-weight:300">
       <td class="gred">Status
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="2">
         
        &nbsp;&nbsp;&nbsp; Day  
           <input type='radio' checked="checked" value="Day" name="dstatus"/>
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Boarder
           <input type='radio' value="Boarder" sex name="dstatus"/>
         &nbsp;</td> </tr>
      <tr style="font-size:12px; font-weight:300">
       <td class="gred">Admission No.<div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="2">
         <input type='text' name="admission" size="15" required= "required" />
         &nbsp; &nbsp;&nbsp;
        Sponsored By 
         <select name="ngo"  >
             <option value="N"> -- Select NGO --
             <?php
			 	// get level from database
				$queylevel = mysql_query("SELECT name, ngoid from schoolinfo.ngo_tb");
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['ngoid'];?>"> <?php  echo $rowdept['name'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
         
         <input  type="hidden" name="level" value="<?php  echo $gtlevel?>" />
       </td> </tr>
         
          <tr>
      <td class="gred"> Title
      
      </td>
      	<td colspan="2">
        <select name="title">
        	<option value="Mr"> Mr. </option>
            <option value="Miss" > Miss. </option>
             <option value="Miss" > Ms </option>
            
        </select>
        </td>
      </tr> 
                                                         
        <tr>
           <td class="gred">Surname
           <div style="color:#F00; float:right; font-size:16px" >* </div>
           </td> <td>
           <input type='text' name="surname" size="50" required= "required"/>
           </td> <td style="color:#F00;">&nbsp;</td></tr>
       <tr>
     		<td class="gred">First Name
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td colspan="2">
            <input type="text" name="fname" size="50" required= "required"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" />
      </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         Male <input type='radio' checked="checked" value="M" name="sex"/> 
         Female<input type='radio' value="F" sex name="sex"/>
         </td></tr>
         
     <tr>
         <td class="gred">Admission Date
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
          <input type="text" name="doa" id="date" required= "required" />
         </td></tr>
         
       <tr><td class="gred">Academic Year
       <div style="color:#F00; float:right; font-size:16px" >* </div>
       </td> <td colspan="2">
      <select name="year" required= "required">
      		<option value=""> -- Year --</option>
           <?php
		   $tr_qu = mysql_query("SELECT distinct(year) from schoolinfo.academic_year
								order by session desc ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
            <option value="<?php echo $yr['year']; ?>" > <?php echo $yr['year']; ?> </option>
            <?php
			}
			?>
      </select>
      &nbsp;&nbsp; &nbsp;&nbsp; &nbsp;&nbsp; &nbsp;&nbsp;&nbsp;&nbsp;
      Term
       <select name="term" required= "required">
        	<option value=""> --- Select Term ---</option>
            <?php
				$termquery = mysql_query("SELECT id , term from schoolinfo.term order by id");
				while($termrow = mysql_fetch_array($termquery))
				{
			
			?>
            <option value="<?php  echo $termrow['id']; ?>"> <?php  echo $termrow['term']; ?> </option>
            
            <?php
				}
			?>
        </select>
       </td></tr>
      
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
         &nbsp;&nbsp;
        Class 
        <select name="class" required= "required">
        	<option value=""> --- Select Class ---</option>
            <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
												where levelid =$gtlevel 
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
        </select>
         </td></tr>
         
         <tr>
         <td class="gred">Former School</td> <td colspan="2">
          <textarea rows="3" cols="40" name="fschool">
          
          </textarea>
   </td></tr>
                                                            <tr id='bgg'><td></td> <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
       </form>        
       
       
       <tr> 
       <td colspan="3">&nbsp;</td>
       </tr>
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