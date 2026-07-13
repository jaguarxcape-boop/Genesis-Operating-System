<?php
include_once("../connections/connection.php");	
	
	     		
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>dept</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADD CLASSIFIED CLASSES IN THE SCHOOL</td> </tr>
                                                            <tr>
                                                              <td colspan="3" >
       <?php
	   
	   if (isset($_POST['send']))
			{
				// get form variables
				
				$name = strtoupper($_POST['dept_name']);
								
				echo "<div style='color:red; font-weight:bold;'> ";
				PreventEmpty($name);
				PreventDuplication($name);
				echo "<div>";
				$query = mysql_query("insert into schoolinfo.classified_cls
									(clfd)
									values('$name')") or die(mysql_error());
									
				echo "<div style='color:#09C; font-weight:bold;'>   Department entered successfully </div>";
			}
			
			
			function PreventEmpty($dpt)
			{
				if(($dpt == ''))
				{
					echo "Fields marked * are mandatory. Please make sure you fill all those fields before submiting."; exit;
				}
			}
			
			function PreventDuplication($dept_name)
			{
				$query = mysql_query("SELECT cfid, clfd from schoolinfo.classified_cls
										WHERE clfd = '$dept_name'");
				$row = mysql_fetch_array($query);
				$name = $row['clfd'];
				$id = $row['cfid'];
				
				if(mysql_num_rows($query) == 1)
				{
					echo "Department name " . $name . " with id " . $id . " already exists in the database";exit;
				}
			}
       
       $gt_dep = mysql_query("SELECT clfd from schoolinfo.classified_cls") or die(mysql_error());  	
	
	

	   ?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
       
                                                         
        <tr>
          <td class="gred">Classified Class
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td>
              <input type='text' name="dept_name" size="50" required= "required"/>
            </td> <td style="color:#F00;">**Error</td></tr>
                                                            <tr id='bgg'><td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> <td>&nbsp;</td></tr>
       </form>        
       
        <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"><td></td> <td>Classified  Class</td> <td>&nbsp;</td></tr>
        <?php
		while($ft_dep = mysql_fetch_array($gt_dep))
		{
		?>
        <tr ><td></td> <td><?php echo $ft_dep['clfd']; ?></td> <td>&nbsp;</td></tr>
      <?php
		}
	  ?>
       <tr> 
       
       <td colspan="3">
       
       
       </td>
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