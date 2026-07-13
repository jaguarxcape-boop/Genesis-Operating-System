<?php
include_once("../connections/connection.php");	
		
		
	// get department from department table
		$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '10'");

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
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:1%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">PROGRESS DEVELOPMENT CATEGORIES</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
        <?php
			if(isset($_POST['send']))
			{
			 // get variables 
			 $level = $_POST['level'];
			 $long_name = strtoupper($_POST['long_name']);	
			 $dept = $_POST['department'];
			  $sht = $_POST['sht'];	 
		
				// prevent duplication
				preventDuplication($sht, $long_name);
				
				// insert into database
				$query_subject = mysql_query("insert into schoolassess.dev_prog
											(deptid, short_name, long_name)
											values('$dept', '$sht','$long_name')") or die(mysql_error());
						
				
				echo "<div style='color:#09C; font-weight:bold;'>   Progress Category ". $long_name. " added successfully </div>";
			}
			
			
			function preventDuplication($sht, $name)
			{
				$qugetDuplicate = mysql_query("SELECT short_name, long_name from schoolassess.dev_prog
												WHERE long_name = '$name'");	
				if(mysql_num_rows($qugetDuplicate) >=1)
				{
					echo "<div style='color:red; font-weight:bold;'> ";
					echo "Progress Category ". $name ." already exists in the datbase." ;exit;
					echo "<div>";
				}
			}
			
			
				
		?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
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
             </select></td></tr>
      <tr>
       <td width="18%" class="gred">Short Name
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="2">
         <input type='text' name="sht" size="30" required= "required" />
        
         <input type="hidden" name="level" value="<?php  echo '10';?>" /> &nbsp; &nbsp;&nbsp;</td> </tr> 
                                                         
        <tr>
          <td class="gred">Long Name
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td width="61%">
              <input type='text' name="long_name" size="50" required= "required"/>
            </td> <td width="21%" style="color:#F00;">&nbsp;</td></tr>
         
     
         
         
         
                                                            <tr id='bgg'><td></td> <td>
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td></td></tr>
       </form>        
       
       
     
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