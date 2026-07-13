<?php
include_once("../connections/connection.php");	

		//get form variable
	
	if(isset($_POST['send']))
	{
		$town = $_POST['town'];
		$school = $_POST['school'];
		
		$dup = mysql_query("SELECT * from schoolinfo.shs_school
							WHERE school = '$school'")or die(mysql_error());
		if(mysql_num_rows($dup) == 1)
		{
			echo $school . " has already been entered into the database ";
		}
		else
		{
			$insert = mysql_query("insert into schoolinfo.shs_school
									(school, town)
									values('$school','$town')") or die(mysql_error());
		}
	}
		$sch_query = mysql_query("SELECT * from schoolinfo.shs_school")  or die(mysql_error());
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - shs</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">SENIOR HIGH SCHOOLS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter name and location of school</td> </tr>
                                                            
           <form name="frm" action="" method="post">
         
          <tr>
            <td width="17%" class="gred">Town</td>
            <td colspan="2">
              <input type='text' name="town" size="50" required= "required"/>
              </td>
          </tr> 
                                                         
        <tr>
           <td class="gred">School Name
           </td> <td colspan="2">
             <input type='text' name="school" size="80" required= "required"/>
           </td> </tr>
                                                            <tr id='bgg'><td></td> <td width="33%"></td> <td width="50%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
       </form>        
       
       
       <tr> 
       <td>&nbsp;</td>
       <td>&nbsp;</td>
       <td>&nbsp;</td>
       </tr>
        <tr> 
       <td>No.</td>
       <td>School Name</td>
       <td>Town/ Location</td>
       </tr>
       <?php
	   	$num = 1;
	   while($row = mysql_fetch_array($sch_query))
	   {
	   ?>
        <tr> 
       <td><?php echo $num; ?></td>
       <td><?php  echo $row['school']; ?></td>
       <td><?php  echo $row['town']; ?></td>
       </tr>
       <?php
	   $num++;
	   }
	   ?>
        <tr> 
       <td>&nbsp;</td>
       <td>&nbsp;</td>
       <td>&nbsp;</td>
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